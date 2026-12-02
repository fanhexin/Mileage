using System.Runtime.InteropServices;

namespace ConnectivityConstants;

[StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
public struct CalibrationData
{
	public ECalibrationStatus status;

	public int speed;

	public int lowTargetSpeed;

	public int highTargetSpeed;

	public void SetStatus(int statusNumber)
	{
		status = (ECalibrationStatus)statusNumber;
	}

	public void Reset()
	{
		status = ECalibrationStatus.E_None;
		speed = 0;
		lowTargetSpeed = 0;
		highTargetSpeed = 0;
	}

	public override string ToString()
	{
		return $"CalibrationData - Status:{status} | Speed:{speed} | LowTargetSpeed:{lowTargetSpeed} | HighTargetSpeed:{highTargetSpeed}";
	}
}
