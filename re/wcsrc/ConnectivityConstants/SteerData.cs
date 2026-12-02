using System.Runtime.InteropServices;

namespace ConnectivityConstants;

[StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
public struct SteerData
{
	public SteerDirectionStatus SteerDirection;

	public int SteerMagnitude;

	public bool isIndicatingSteerFound;

	public string DeviceName;
}
